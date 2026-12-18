/**
 * ⭐⭐ **Privacy holes — the blocking drive** (the privacy-holes build;
 * docs/requirements/privacy-holes-requirements.md § The drive, fourteen
 * steps; the plan's § Test & gate strategy is the "fails when" column),
 * against the real socket.
 *
 * The drive in one sentence: *every promise about who may read a person's
 * data is kept where the data is read — by `cat` and `ls`, by a wizard's
 * `eval`, by the CMS — while the world's machinery and an institution's
 * seat read as before; a title holder sets who reads their branch, a person
 * sets what others see about them, a constable opens one home only with a
 * cause, a secret ballot is secret where it is stored, and a restart keeps
 * all of it.*
 *
 * Driven 2026-12-06: 14/14 on a fresh world (the plan's § Drive record),
 * and B2 — steps 2, 4, 8, 12 and 13 each went red against a deliberate
 * break of the rule it asserts. Every
 * checkpoint asserts the SENTENCE the requirements' transcript gives (or the
 * shipped line a verb already prints), never only "not refused" (B2): each
 * refusal is matched to its own row's words, each own-read to a value, and
 * the three-state steps (8, 9, 10, 12) read refused → admitted → refused so
 * a setting that never applied, or never closed, fails.
 *
 * Where it stands (the scaffold, never a placeholder locality —
 * `lint:wire-content`): the testbed bank, where every person stands so a
 * person-addressed verb (`chronicle`, `competence`, `score`) reaches its
 * subject. The plan's general store is the testbed hall here (a Business
 * whose appointing authority is the testbed committee, so its proprietor is
 * a seated player); the house whose books step 6 reads is the testbed bank.
 *
 * People:
 * - **A** — arrived (`arrive`: the Arrival Note filed in A's home papers),
 *   banked, a horticulture band from the test world's `practice`;
 * - **B** — arrived too, so B's home folder is listed beside A's; the
 *   testbed bank's teller from step 6;
 * - **C** — a third player (a voter; the stranger to A's contact list);
 * - **W** — the wizard axis and the testbed committee (a governed `eval`
 *   needs a parcel); no title over either home; arrived and banked, so W's
 *   own reads have something to answer;
 * - **P** — the testbed hall's proprietor (the testbed committee is its
 *   appointing authority) and the testbed bank's officer;
 * - **S** — the testbed hall's host (its staff);
 * - **K** — a constable: the Moderators' Guild, then the Constabulary (the
 *   court drive's two `house appoint`s);
 * - **the founder** — the executive, holder of the `/home` root; the
 *   Governor and the Minister of Finance by default.
 *
 * Adapted from the requirements' transcript, recorded in the plan's drive
 * record:
 * - step 2's public read is `/platform/conduct/current`, a public DOCUMENT:
 *   a wiki article lives in the wiki collection, not the document store, so
 *   `cat /wiki/…` is not a document read at all;
 * - step 6 has no piecework order (the plan's addition): a `fulfills` seat
 *   and an order chain are not in the scaffold; the elevation is unit-proved
 *   (W4/W5). The wage is a real shift's (`clock on`, two game-hours, `clock
 *   off`), paid by the house at the settle;
 * - step 11 has no fight or hire (the plan's addition): the banked
 *   competence read inside a contest is unit-proved (W5);
 * - step 13 saves through the CMS's REST route as A (G2: no shell verb
 *   writes a document into a home).
 *
 * Run (after `reset:db`): `WIRE_BOOT=1 WIRE_PORT=<port>
 * WIRE_FRAME_TIMEOUT=180000 WIRE_BOOT_TIMEOUT=2400000 npx vitest run
 * tests/privacy-holes.dirty.wire.test.ts` — the frame timeout because
 * `reserve supply` (step 6) scans every holder snapshot and took 45 s on a
 * loaded box.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  expectRefused,
  restartWorld,
  arrive,
  forceDocument,
  askVoteForTest,
  storedBallotsForTest,
  advanceWorldClock,
  SERVER_URL,
  BANK,
  TESTBED,
  BANK_BUSINESS,
  VENUE,
  owe,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'arrives three characters (each Arrival Note stays on the book and in the home papers), ' +
  'appropriates fifty from the treasury to the testbed bank and pays a wage and a shift from it, ' +
  'files a receipt document in the testbed hall\'s papers, saves three documents into a home, ' +
  'writes moderation record rows (two inspections, a screening flag), opens three votes whose ' +
  'ballots are kept, hires a constable, a teller and a host, and moves the world clock';

declareFile({
  file: 'privacy-holes.dirty.wire.test.ts',
  // `saxonberg` ships the Moderators' Guild a constable is hired from (the
  // court drive's precedent; alpha-places D23); `generic-objects` the person
  // kind the testbed teller extends.
  packs: ['platform', 'test-fixtures', 'generic-objects', 'saxonberg'],
  dirtyReason: DIRTY_REASON,
});

/** The guild a constable is admitted to before the Constabulary appoints them. */
const GUILD = '/guild/moderators';
const CONSTABULARY = '/compact/constabulary';
/** A governed eval runs inside a parcel its giver's committee holds. */
const PARCEL = `--parcel ${TESTBED}`;
/** The testbed hall's papers — a business's own branch, public until its holder says otherwise. */
const HALL_PAPERS = `${VENUE}/papers`;
/** The word the wire world's host-filter fixture lists (packages/wire/fixtures/host-filter.txt). */
const FILTERED = 'zorp';
/** A public document, read by anyone, in a tree no home holds. */
const PUBLIC_DOC = '/platform/conduct/current';
const run = Date.now().toString(36);

/**
 * Plain, one-spaced text, as a player reads it — with the entities MML
 * escapes decoded (`&lt;your statement&gt;`, `&quot;`), `&amp;` last (the
 * court drive's squash).
 */
const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Run a line and return everything it said (the reply and what trails it). */
async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

/** Everything `s` has been sent since its last clear, as one line. */
function heard(s: Session): string {
  return squash(s.allFrames().map((f) => String(f.body ?? '')).join(' '));
}

/** The home key a session's one character answers to (`/home/<playerId>`). */
function keyOf(s: Session): string {
  const id = s.rosterCharacters()[0]?.playerId;
  if (typeof id !== 'string' || id === '') throw new Error(`no playerId on ${s.handle}'s roster`);
  return id;
}

/** Every `/home/<key>` path an `ls` answer lists. */
function homesIn(text: string): string[] {
  // A folder prints with its trailing `/` (paths W3c).
  return text.split(/\s+/).filter((w) => /^\/home\/[^/\s]+\/?$/.test(w)).map((w) => w.replace(/\/$/, ''));
}

/**
 * ⭐ Read one expression with `s`'s own `eval`, inside the testbed parcel.
 * `value` is the JSON the expression answered, or `undefined` when the run
 * answered anything else — a refusal's line, an error. `line` is the whole
 * reply, so a refusal is asserted by its own words.
 */
async function evalRead(s: Session, expr: string): Promise<{ line: string; value: unknown }> {
  const { text } = await say(s, `eval ${PARCEL} return (async () => 'EXV[' + JSON.stringify(await (${expr})) + ']EXV')()`);
  const m = /EXV\[([\s\S]*?)\]EXV/.exec(text);
  if (!m) return { line: text, value: undefined };
  // eval shows a returned string with its quotes escaped (`{\"minor\":…}`),
  // so an object's JSON arrives backslashed; a number arrives bare.
  for (const candidate of [m[1]!, m[1]!.replace(/\\(["\\])/g, '$1')]) {
    try {
      return { line: text, value: JSON.parse(candidate) as unknown };
    } catch {
      // the next reading; none parsing answers no value, and the step fails on its line
    }
  }
  return { line: text, value: undefined };
}

/** Fail unless an eval read answered a value (never a refusal, never an error). */
function answered(read: { line: string; value: unknown }, what: string): unknown {
  expect(read.value, `${what} — an own read must answer: ${read.line}`).not.toBeUndefined();
  expect(read.line, `${what} — no refusal`).not.toMatch(/You may read only|keeps their|You hold no title|denied|error:/);
  return read.value;
}

/** Fail unless an eval read was refused with exactly `line` (never a value). */
function refusedWith(read: { line: string; value: unknown }, line: string | RegExp, what: string): void {
  expect(read.value, `${what} — must not answer: ${read.line}`).toBeUndefined();
  if (typeof line === 'string') expect(read.line, what).toContain(line);
  else expect(read.line, what).toMatch(line);
}

/**
 * ⭐ Save a document through the CMS's REST route, as `s` (G2): the CSRF
 * token, then the write. A new document in a home is the runtime-authored
 * kind (a script), its body stored as written. Returns the status and the
 * body, so two saves can be compared.
 */
async function cmsSave(s: Session, path: string, body: string): Promise<{ status: number; json: Record<string, unknown> }> {
  const base = SERVER_URL();
  const headers = { cookie: s.cookie };
  const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
  // A write names the version it read (mcp D8): stat for it ('new' when absent).
  const { version } = (await (
    await fetch(`${base}/api/cms/stat?backend=document&path=${encodeURIComponent(path)}`, { headers })
  ).json()) as { version?: string };
  const res = await fetch(`${base}/api/cms/write`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend: 'document', path, body, version: version ?? 'new' }),
  });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

/**
 * A vote's stored rows, as the test world's seam reads them — through the
 * harness's door (`/auth/test-ballots`): `VoteApi.storedBallotsForTest` is
 * `@TestOnly`, and eval never binds a seam.
 */
async function storedBallots(vote: number): Promise<Record<string, unknown>[]> {
  const rows = await storedBallotsForTest(vote);
  expect(Array.isArray(rows), JSON.stringify(rows)).toBe(true);
  return rows;
}

/** Open a vote in a named secrecy mode, asked by W (the staging seam; no command offers a mode). */
async function askInMode(question: string, secrecy: 'public' | 'secret-final' | 'secret-changeable'): Promise<number> {
  const n = await askVoteForTest(w.handle, question, ['yes', 'no'], secrecy);
  expect(typeof n).toBe('number');
  expect(n).toBeGreaterThan(0);
  return n;
}

/** How many queue rows K reads that are a host-filter flag about A's home. */
async function homeFlags(): Promise<{ count: number; entries: number[] }> {
  const { text } = await say(k, 'mod queue', 1_000);
  const re = new RegExp(
    `#(\\d+) · \\d{1,2}:\\d{2} · flag · about a home \\(${escape(aName)}'s\\) · the host filter · no rule cited`,
    'gi',
  );
  const entries = [...text.matchAll(re)].map((m) => Number(m[1]));
  return { count: entries.length, entries };
}

let founder: Session;
let a: Session;
let b: Session;
let c: Session;
let w: Session;
let p: Session;
let s: Session;
let k: Session;
let aName = '';
let bName = '';
let cName = '';
let aKey = '';
let bKey = '';
let aHome = '';
let aNote = '';
let aId = '';
let wNote = '';
const RECEIPT = `${HALL_PAPERS}/receipt-${run}`;
const RECEIPT_FACE = `A receipt from the testbed hall: one lantern, six zorkmids (privacy drive ${run}).`;
const JOURNAL = () => `${aHome}/journal`;
const JOURNAL_DOC = () => `${aHome}/journal/day-${run}`;
const JOURNAL_TEXT = `Day one at the testbed bank (${run}).`;

/** Step 7's three votes. */
let changeable = 0;
let final = 0;
let publicVote = 0;
/** The changeable vote's totals as `poll` showed them at close. */
let changeableTotals = '';

/** Step 12's inspection and step 14's. */
let firstInspection = 0;
let secondInspection = 0;
const liveInspections: number[] = [];
/** Step 13's flag, which step 14's inspection answers. */
let homeFlag = 0;

const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
};

const CAUSE = `reported: a page of threats filed in their home (${run})`;
const CAUSE_2 = `a filtered word saved into their home (${run})`;

/** Open everyone, at the testbed bank, with the options each needs (also after the restart). */
async function openAll(): Promise<void> {
  founder = await Session.open('founder', { startLocation: BANK });
  a = await Session.open(aName, { startLocation: BANK });
  b = await Session.open(bName, { startLocation: BANK });
  c = await Session.open(cName, { startLocation: BANK });
  w = await Session.open(w?.handle ?? uniqueHandle('ph-w'), { startLocation: BANK, wizard: true, committees: [TESTBED] });
  p = await Session.open(p?.handle ?? uniqueHandle('ph-p'), { startLocation: BANK, committees: [TESTBED] });
  s = await Session.open(s?.handle ?? uniqueHandle('ph-s'), { startLocation: BANK });
  k = await Session.open(k?.handle ?? uniqueHandle('ph-k'), { startLocation: BANK, accountAgeS: 86_400 });
  // `house appoint`, `chronicle <name>`, `mod inspect <name>` reach whoever
  // is here and introduced — an un-introduced player reads as *a human*.
  for (const x of [a, b, c, w, p, s, k]) await say(x, 'introduce');
}

suite('privacy holes — the blocking drive, steps 1–14', () => {
  beforeAll(async () => {
    aName = uniqueHandle('ph-a');
    bName = uniqueHandle('ph-b');
    cName = uniqueHandle('ph-c');
    await openAll();
    aKey = keyOf(a);
    bKey = keyOf(b);
    aHome = `/home/${aKey}`;
    aNote = `${aHome}/papers/arrival-note`;
    aId = `/platform/agent/Avatar/${aKey}`;
    wNote = `/home/${keyOf(w)}/papers/arrival-note`;

    // A, B and W arrive: the Arrival Note in each home's papers, its
    // principal as coin in hand. A and W bank it, so each has an account
    // whose rows step 4 reads; B banks for step 6's wage.
    for (const x of [a, b, w]) {
      await arrive(x);
      expect((await say(x, 'bank open')).text, `${x.handle} opens an account`).toMatch(/account/i);
    }
    for (const x of [a, w]) expectOk((await say(x, 'bank deposit coins')).r);
    // A's competence has something in it (the test world's `practice`), so
    // the card's bands can be seen to go (step 11).
    expectOk((await say(a, 'practice horticulture hard success')).r);

    // K is a constable: admitted to the guild, appointed by the founder (the High Constable).
    expectOk((await say(founder, `house appoint ${k.handle} to member at ${GUILD}`)).r);
    expectOk((await say(founder, `house appoint ${k.handle} to constable at ${CONSTABULARY}`)).r);
    // S is the testbed hall's staff (P holds it: the testbed committee is its appointing authority).
    expectOk((await say(p, `house appoint ${s.handle} to host at ${VENUE}`)).r);
    // A receipt filed in the hall's papers — staged, as the machine files a business's paper.
    await forceDocument(RECEIPT, 'instrument', { face: RECEIPT_FACE, history: [] });
    // A dirty world may hold a crashed run's setting: the hall's papers back to their default.
    await say(p, `title readers ${HALL_PAPERS} --inherit`);
  }, 600_000);

  afterAll(async () => {
    for (const n of liveInspections) await k?.cmd(`mod inspect --entry ${n} --lift`).catch(() => undefined);
    await p?.cmd(`title readers ${HALL_PAPERS} --inherit`).catch(() => undefined);
    if (aHome) await a?.cmd(`title readers ${JOURNAL()} --inherit`).catch(() => undefined);
    for (const x of [founder, a, b, c, w, p, s, k]) if (x?.isOpen()) x.close();
    console.log(`\n── privacy-holes drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('step 1 [instant · player] — A: `ls /home` lists every home folder, A\'s and B\'s; `ls` of A\'s home lists the papers; the Arrival Note reads in full', async () => {
    const homes = homesIn((await say(a, 'ls /home')).text);
    expect(homes.length, 'a listing, not an empty answer').toBeGreaterThan(1);
    expect(homes).toContain(aHome);
    expect(homes).toContain(`/home/${bKey}`);
    const own = await say(a, `ls ${aHome}`);
    expectOk(own.r);
    expect(own.text, own.text).toMatch(/papers/);
    const read = await say(a, `cat ${aNote}`);
    expectOk(read.r);
    expect(read.text, read.text).toMatch(/An Arrival Note/);
    expect(read.text, read.text).toMatch(/Discharge: forgiven on the first wage earned/);
    note(`1 green: ${homes.length} homes listed; A's note read`);
  }, 120_000);

  it('step 2 [instant · player] — B: A\'s folder is listed; inside it, `ls` and `cat` are refused with the documents line; `ls -R` holds nothing of A\'s; a public document reads', async () => {
    expect(homesIn((await say(b, 'ls /home')).text)).toContain(aHome);
    // The same `cat` that read for A at step 1 — so the refusal is the rule, not a bad path.
    const list = await say(b, `ls ${aHome}`);
    expectRefused(list.r);
    expect(list.text, list.text).toContain(`You hold no title over ${aHome}, and it is not public.`);
    const read = await say(b, `cat ${aNote}`);
    expectRefused(read.r);
    expect(read.text, read.text).toContain(`You hold no title over ${aNote}, and it is not public.`);
    expect(read.text, '⛔ not a word of the paper').not.toMatch(/An Arrival Note/);
    const deep = await say(b, 'ls -R /home', 2_000);
    // The positive control: the recursive listing names B's OWN paper, so a
    // listing that showed nothing at all could not pass the check below.
    expect(deep.text, 'a recursive listing ran').toContain(`/home/${bKey}/papers/arrival-note`);
    expect(deep.text.split(/\s+/).filter((l) => l.startsWith(`${aHome}/`)), '⛔ nothing under A\'s home').toEqual([]);
    const pub = await say(b, `cat ${PUBLIC_DOC}`);
    expectOk(pub.r);
    expect(pub.text, pub.text).toContain(`path: ${PUBLIC_DOC}`);
    expect(pub.text, pub.text).toContain('kind: conduct-code');
    note('2 green: A\'s folder listed, its inside refused by both routes, the conduct code read');
  }, 120_000);

  it('step 3 [instant · player] — B: `chronicle A` is refused (history private by default); `competence A` reads (public by default); an authored character\'s chronicle reads', async () => {
    const history = await say(b, `chronicle ${aName}`);
    expect(history.text, history.text).toMatch(new RegExp(`${escape(aName)} keeps their history private\\.`, 'i'));
    const bands = await say(b, `competence ${aName}`);
    expectOk(bands.r);
    expect(bands.text, bands.text).toMatch(new RegExp(`${escape(aName)} — competence`, 'i'));
    expect(bands.text, bands.text).toMatch(/horticulture — \w+/);
    expect(bands.text).not.toMatch(/keeps their competence private/);
    // The testbed bank's teller is authored (no player): public, and unasked.
    const authored = await say(b, 'chronicle teller');
    expectOk(authored.r);
    expect(authored.text, authored.text).toMatch(/Nothing is written down about (the|a) teller|Prologue|Deeds/i);
    expect(authored.text).not.toMatch(/keeps their history private/);
    note('3 green: A\'s history refused, A\'s competence and the teller\'s chronicle read');
  }, 120_000);

  it('step 4 [instant · staged] — W, from `eval`: A\'s money, instruments, standing logs, chronicle, transcript and papers are each refused in words; raw persistence is refused; W\'s own answer', async () => {
    // Counts first: A has an account to be refused, and W one to read.
    const aAccounts = answered(await evalRead(w, `(await BankingApi.accountIdsOf('${aId}')).length`), 'A\'s account lookup (untouched)');
    expect(aAccounts as number).toBeGreaterThanOrEqual(1);
    const acct = `(await BankingApi.accountIdsOf('${aId}'))[0]`;
    const own = `(await BankingApi.accountIdsOf(self.getIdentityPath()))[0]`;

    refusedWith(await evalRead(w, `(await BankingApi.entriesFor(${acct})).length`), 'You may read only your own accounts.', 'A\'s bank entries');
    refusedWith(await evalRead(w, `BankingApi.balanceOf(${acct})`), 'You may read only your own accounts.', 'A\'s balance');
    refusedWith(await evalRead(w, `(await ContractApi.instrumentsOf('${aId}')).length`), 'You may read only your own accounts.', 'A\'s instruments');
    refusedWith(await evalRead(w, `(await RenownApi.eventsFor('${aId}')).length`), 'You may read only your own standing.', 'A\'s renown events');
    refusedWith(await evalRead(w, `(await StandingApi.eventsFor('consumer', '${aId}')).length`), 'You may read only your own standing.', 'A\'s consumer events');
    refusedWith(
      await evalRead(w, `(await StuffApi.findByIdentityPath('${aId}')[0].chronicleEntries()).length`),
      new RegExp(`${escape(aName)} keeps their history private\\.`, 'i'),
      'A\'s chronicle',
    );
    refusedWith(await evalRead(w, `(await StuffApi.findByIdentityPath('${aId}')[0].transcriptEntries()).length`), 'You may read only your own history.', 'A\'s transcript');
    refusedWith(
      await evalRead(w, `(await DocumentApi.read('${aNote}'))?.getKind()`),
      `You hold no title over ${aNote}, and it is not public.`,
      'A\'s Arrival Note by DocumentApi',
    );
    // ⭐ The floor: raw persistence is closed to eval, reads AND writes.
    refusedWith(await evalRead(w, `(await PersistApi.find('bank_ledger', {})).length`), /denied PersistApi\.find\(\)/, 'PersistApi.find');
    refusedWith(
      await evalRead(w, `PersistApi.save('diagnostics', { probe: 'privacy-holes drive — must be refused' })`),
      /denied PersistApi\.save\(\)/,
      'PersistApi.save',
    );

    // The same reads of W's own records answer — so neither a blanket
    // refusal nor a blanket pass survives this step.
    expect(answered(await evalRead(w, `(await BankingApi.entriesFor(${own})).length`), 'W\'s entries') as number).toBeGreaterThanOrEqual(1);
    answered(await evalRead(w, `BankingApi.balanceOf(${own})`), 'W\'s balance');
    expect(answered(await evalRead(w, `(await ContractApi.instrumentsOf(self.getIdentityPath())).length`), 'W\'s instruments') as number).toBeGreaterThanOrEqual(1);
    answered(await evalRead(w, `(await RenownApi.eventsFor(self.getIdentityPath())).length`), 'W\'s renown events');
    answered(await evalRead(w, `(await StandingApi.eventsFor('consumer', self.getIdentityPath())).length`), 'W\'s consumer events');
    answered(await evalRead(w, `(await self.chronicleEntries()).length`), 'W\'s chronicle');
    answered(await evalRead(w, `(await self.transcriptEntries()).length`), 'W\'s transcript');
    expect(answered(await evalRead(w, `(await DocumentApi.read('${wNote}'))?.getKind()`), 'W\'s Arrival Note')).toBe('instrument');
    note('4 green: ten refusals in their own words, eight own reads answered');
  }, 180_000);

  it('step 5 [instant · player] — A reads A\'s own as before; B sees A\'s public card (the renown band)', async () => {
    const statement = await say(a, 'bank statement');
    expectOk(statement.r);
    expect(statement.text, statement.text).toMatch(/Statement/);
    expect(statement.text, statement.text).toMatch(/Current balance: \d+/);
    const standing = await say(a, 'standing');
    expectOk(standing.r);
    expect(standing.text, standing.text).toMatch(/Your standing Play \(engagement\): \w+\./);
    const score = await say(a, 'score');
    expectOk(score.r);
    expect(score.text, score.text).toContain('Your standing');
    expect(score.text, score.text).toMatch(/for the full detail\./);
    const chron = await say(a, 'chronicle');
    expectOk(chron.r);
    expect(chron.text, chron.text).toMatch(/Your chronicle is just beginning|Prologue|Deeds/);
    const comp = await say(a, 'competence');
    expectOk(comp.r);
    expect(comp.text, comp.text).toMatch(/Competence .*horticulture — \w+/);
    const wallet = await say(a, 'wallet');
    expectOk(wallet.r);
    expect(wallet.text, wallet.text).toMatch(/You hold an Arrival Note for twenty zorkmids, at no interest, to the Treasury/);
    const card = await say(b, `score ${aName}`);
    expectOk(card.r);
    expect(card.text, card.text).toMatch(/renown: \w+/);
    note('5 green: A\'s six own reads; B reads A\'s renown band on the card');
  }, 120_000);

  it('step 6 [instant · staged] — the house\'s seat reads its books; the Governor reads the reserve and its audit; a wage and a shift are paid; none is refused', async () => {
    // P takes the house's officer seat and hires B (the appointment stands the
    // house up); then the house has money to pay from: an appropriation (the
    // Minister of Finance's).
    expectOk((await say(p, `house appoint me to officer at ${BANK_BUSINESS}`)).r);
    expectOk((await say(p, `house appoint ${bName} to teller at ${BANK_BUSINESS}`)).r);
    const funded = await say(founder, `treasury appropriate 50 to ${BANK_BUSINESS}`);
    expectOk(funded.r);
    expect(funded.text, funded.text).toMatch(/The Treasury appropriates 50 zorkmids to the testbed bank\. The supply is unchanged\./);

    const book = await say(p, 'house book');
    expectOk(book.r);
    expect(book.text, book.text).toMatch(/Loans: .*Supplier terms payable: .*Wages in arrears:/);
    expect(book.text).not.toMatch(/You may read only/);
    const pnl = await say(p, 'house pnl');
    expectOk(pnl.r);
    expect(pnl.text, pnl.text).toMatch(/P&L: .*running balance: \d+/);
    expect(pnl.text).not.toMatch(/You may read only/);

    const balance = async (): Promise<number> => {
      const said = (await say(b, 'bank')).text;
      const held = /Your balance is (\d+(?:\.\d+)?) zorkmids?/.exec(said)?.[1];
      expect(held, said).toBeDefined();
      return Math.round(Number(held) * 100) / 100;
    };
    const before = await balance();
    // ⭐ money-sweep Q3: payroll pays only what the house owes — stand it.
    await owe(BANK_BUSINESS, b, 5);
    const paid = await say(p, `house payroll ${bName} 5`);
    expectOk(paid.r);
    expect(paid.text, paid.text).toMatch(/You pay .* a wage of 5 zorkmids/);
    const afterPayroll = await balance();
    expect(Math.round((afterPayroll - before) * 100) / 100, 'the payroll landed in B\'s own account').toBe(5);

    // The Governor: the dashboard and the conservation audit.
    const reserve = await say(founder, 'reserve');
    expectOk(reserve.r);
    expect(reserve.text, reserve.text).toMatch(/the perpetual, held/);
    expect(reserve.text, reserve.text).toMatch(/window advances outstanding/);
    const auditStart = Date.now();
    const audit = await say(founder, 'reserve supply');
    note(`6: \`reserve supply\` answered in ${((Date.now() - auditStart) / 1000).toFixed(1)}s`);
    expectOk(audit.r);
    expect(audit.text, audit.text).toMatch(/Money supply \(zorkmids\): /);

    // A shift, paid at the settle: on, two game-hours, off.
    const on = await say(b, 'clock on');
    expectOk(on.r);
    expect(on.text, on.text).toContain('You clock on at the testbed bank.');
    await advanceWorldClock('2 hours');
    const off = await say(b, 'clock off');
    expectOk(off.r);
    expect(off.text, off.text).toContain('You clock off at the testbed bank. The wage settles to your account');
    const afterShift = await balance();
    expect(afterShift - afterPayroll, `a shift's wage: ${afterPayroll} → ${afterShift}`).toBeGreaterThanOrEqual(5);
    note(`6 green: book and P&L read by the seat; reserve and audit; payroll +5, shift +${afterShift - afterPayroll}`);
  }, 240_000);

  it('step 7 [instant · staged] — a secret vote: three cast, one changes, it closes; `poll` totals as before; no stored ballot links a voter; a secret-final and a public vote each stored in their own mode', async () => {
    // ── secret, changeable (today's poll) ──
    changeable = await askInMode(`Privacy drive ${run}: changeable?`, 'secret-changeable');
    for (const [x, answer] of [[a, 1], [b, 2], [c, 1]] as const) {
      const voted = await say(x, `poll vote ${changeable} ${answer}`);
      expectOk(voted.r);
      expect(voted.text, voted.text).toContain(`Voted on poll ${changeable}. You can change it until it closes.`);
    }
    expectOk((await say(a, `poll vote ${changeable} 2`)).r); // A changes: yes 1 · no 2.
    const open = await storedBallots(changeable);
    expect(open.length, 'three ballots — an empty store passes any "no voter" check').toBe(3);
    for (const row of open) {
      expect(row.voter, JSON.stringify(row)).toBeUndefined();
      expect(typeof row.slip, JSON.stringify(row)).toBe('string');
      expect(JSON.stringify(row)).not.toContain('account:');
    }
    const openSlips = open.map((r) => String(r.slip));
    const ended = await say(w, `poll end ${changeable}`);
    expectOk(ended.r);
    expect(ended.text, ended.text).toContain(`Poll ${changeable} is closed: yes 1 · no 2.`);
    const shown = await say(c, `poll ${changeable}`);
    expectOk(shown.r);
    changeableTotals = 'yes 1 · no 2';
    expect(shown.text, shown.text).toContain(`Poll ${changeable} — Privacy drive ${run}: changeable? closed ${changeableTotals}`);
    const closed = await storedBallots(changeable);
    expect(closed.length, '⭐ kept at close, for a recount').toBe(3);
    for (const row of closed) {
      expect(row.voter, JSON.stringify(row)).toBeUndefined();
      expect(JSON.stringify(row)).not.toContain('account:');
      expect(openSlips, '⭐ every slip replaced at close').not.toContain(String(row.slip));
    }
    expect(closed.filter((r) => r.answer === 1).length, 'yes, as `poll` showed').toBe(1);
    expect(closed.filter((r) => r.answer === 2).length, 'no, as `poll` showed').toBe(2);

    // ── secret, final ──
    final = await askInMode(`Privacy drive ${run}: final?`, 'secret-final');
    for (const [x, answer] of [[a, 1], [b, 2], [c, 2]] as const) expectOk((await say(x, `poll vote ${final} ${answer}`)).r);
    const again = await say(a, `poll vote ${final} 2`);
    expectRefused(again.r);
    expect(again.text, again.text).toContain('Your ballot on this vote is already cast, and a secret, final ballot cannot be changed.');
    const finalOpen = await storedBallots(final);
    const roll = finalOpen.filter((r) => typeof r.voter === 'string');
    const urns = finalOpen.filter((r) => Array.isArray(r.urn));
    expect(roll.length, 'the roll: who has voted').toBe(3);
    expect(urns.length, 'one urn per vote').toBe(1);
    for (const row of roll) {
      expect(String(row.voter), 'the roll CAN be seen to carry a voter').toMatch(/^account:/);
      expect(row.answer, `⛔ a roll row carries no answer: ${JSON.stringify(row)}`).toBeUndefined();
    }
    expect(urns[0]!.voter, '⛔ the urn carries no voter').toBeUndefined();
    expect([...(urns[0]!.urn as number[])].sort(), 'the urn holds every answer').toEqual([1, 2, 2]);
    expectOk((await say(w, `poll end ${final}`)).r);
    const finalClosed = await storedBallots(final);
    expect(finalClosed.filter((r) => typeof r.voter === 'string').length, '⭐ the roll is gone at close').toBe(0);
    expect(finalClosed.filter((r) => Array.isArray(r.urn)).length, 'the urn is kept').toBe(1);

    // ── public — the positive control: the check can see a voter ──
    publicVote = await askInMode(`Privacy drive ${run}: public?`, 'public');
    for (const [x, answer] of [[a, 1], [b, 2]] as const) expectOk((await say(x, `poll vote ${publicVote} ${answer}`)).r);
    const pub = await storedBallots(publicVote);
    expect(pub.length).toBe(2);
    for (const row of pub) {
      expect(String(row.voter), JSON.stringify(row)).toMatch(/^account:/);
      expect([1, 2]).toContain(row.answer);
    }
    note(`7 green: changeable ${changeable} (3 slips, replaced at close, ${changeableTotals}); final ${final} (roll 3 + urn, roll gone at close); public ${publicVote} (voter beside answer)`);
  }, 240_000);

  it('step 8 [instant · player] — A: the home reads private; a folder set public is read by B, the rest of the home is not; `--inherit` closes it again', async () => {
    // A writes a page into a folder of A's home (the CMS: G2).
    const saved = await cmsSave(a, JOURNAL_DOC(), JOURNAL_TEXT);
    expect(saved.status, JSON.stringify(saved.json)).toBe(200);
    expect((await say(a, `title readers ${aHome}`)).text).toContain(`Readers of ${aHome}: private — you (the default for a home).`);

    // Before: B refused inside the folder.
    expect((await say(b, `cat ${JOURNAL_DOC()}`)).text).toContain(`You hold no title over ${JOURNAL_DOC()}, and it is not public.`);

    const opened = await say(a, `title readers ${JOURNAL()} public`);
    expectOk(opened.r);
    expect(opened.text, opened.text).toContain(`${JOURNAL()} and everything in it can now be read by anyone.`);

    // During: B lists and reads the folder — and still nothing else of A's home.
    const list = await say(b, `ls ${JOURNAL()}`);
    expectOk(list.r);
    expect(list.text, list.text).toContain(`day-${run}`);
    const page = await say(b, `cat ${JOURNAL_DOC()}`);
    expectOk(page.r);
    expect(page.text, page.text).toContain(JOURNAL_TEXT);
    expect((await say(b, `cat ${aNote}`)).text).toContain(`You hold no title over ${aNote}, and it is not public.`);
    expect((await say(b, `ls ${aHome}`)).text).toContain(`You hold no title over ${aHome}, and it is not public.`);

    const back = await say(a, `title readers ${JOURNAL()} --inherit`);
    expectOk(back.r);
    expect(back.text, back.text).toContain(`${JOURNAL()} now follows ${aHome}: private.`);

    // After: refused again.
    const after = await say(b, `cat ${JOURNAL_DOC()}`);
    expect(after.text, after.text).toContain(`You hold no title over ${JOURNAL_DOC()}, and it is not public.`);
    expect(after.text).not.toContain(JOURNAL_TEXT);
    note('8 green: refused → read → refused, the note refused throughout');
  }, 180_000);

  it('step 9 [instant · player] — P: the hall\'s papers read public and B reads the receipt; private: B refused, staff read; `--allow B` readmits; B cannot set them', async () => {
    expect((await say(p, `title readers ${HALL_PAPERS}`)).text).toContain(`Readers of ${HALL_PAPERS}: public (the default).`);
    // Before: B reads the receipt.
    const before = await say(b, `cat ${RECEIPT}`);
    expectOk(before.r);
    expect(before.text, before.text).toContain(RECEIPT_FACE);

    const closed = await say(p, `title readers ${HALL_PAPERS} private`);
    expectOk(closed.r);
    expect(closed.text, closed.text).toContain(
      `${HALL_PAPERS} and everything in it can now be read only by the testbed hall's proprietor and staff.`,
    );
    // During: B refused, the staff member reads (private is not nobody), the proprietor reads.
    const refused = await say(b, `cat ${RECEIPT}`);
    expect(refused.text, refused.text).toContain(`You hold no title over ${RECEIPT}, and it is not public.`);
    expect(refused.text).not.toContain(RECEIPT_FACE);
    expect((await say(s, `cat ${RECEIPT}`)).text, 'the staff read').toContain(RECEIPT_FACE);
    expect((await say(p, `cat ${RECEIPT}`)).text, 'the proprietor reads').toContain(RECEIPT_FACE);

    const allowed = await say(p, `title readers ${HALL_PAPERS} --allow ${bName}`);
    expectOk(allowed.r);
    expect(allowed.text, allowed.text).toMatch(new RegExp(`${escape(bName)} can now read ${escape(HALL_PAPERS)}\\.`, 'i'));
    expect((await say(b, `cat ${RECEIPT}`)).text, 'B readmitted').toContain(RECEIPT_FACE);
    expect((await say(c, `cat ${RECEIPT}`)).text, 'C still out').toContain(`You hold no title over ${RECEIPT}, and it is not public.`);
    expect((await say(p, `title readers ${HALL_PAPERS}`)).text).toMatch(
      new RegExp(`Readers of ${escape(HALL_PAPERS)}: private — the testbed hall's proprietor and staff, and ${escape(bName)}\\.`, 'i'),
    );

    const notHers = await say(b, `title readers ${HALL_PAPERS} public`);
    expectRefused(notHers.r);
    expect(notHers.text, notHers.text).toContain(`You hold no title over ${HALL_PAPERS}.`);
    expect((await say(p, `title readers ${HALL_PAPERS}`)).text, 'B changed nothing').toMatch(/private — the testbed hall's proprietor and staff/);
    note('9 green: public → private (staff read, B refused) → B allowed; B cannot set it');
  }, 180_000);

  it('step 10 [instant · player] — A: `privacy` lists the five kinds with the defaults; history public lets B read; private refuses B again', async () => {
    const list = await say(a, 'privacy');
    expectOk(list.r);
    expect(list.text, list.text).toContain('What others can see about you:');
    expect(list.text, list.text).toContain('history private your deeds (chronicle)');
    expect(list.text, list.text).toContain('competence public your competence bands (competence, your card)');
    expect(list.text, list.text).toContain('standing private Play, Make and Fund');
    expect(list.text, list.text).toContain('renown public your renown band (your card)');
    expect(list.text, list.text).toContain('status anyone engaged or idle (who, your card)');
    expect(list.text, list.text).toContain('Set one with: privacy');

    expect((await say(b, `chronicle ${aName}`)).text).toMatch(new RegExp(`${escape(aName)} keeps their history private\\.`, 'i'));
    const opened = await say(a, 'privacy history public');
    expectOk(opened.r);
    expect(opened.text, opened.text).toContain('Your history can now be seen by anyone.');
    const read = await say(b, `chronicle ${aName}`);
    expectOk(read.r);
    expect(read.text, read.text).toMatch(/Nothing is written down about|Prologue|Deeds/);
    expect(read.text).not.toMatch(/keeps their history private/);
    const closed = await say(a, 'privacy history private');
    expectOk(closed.r);
    expect(closed.text, closed.text).toContain('Your history can now be seen only by you.');
    expect((await say(b, `chronicle ${aName}`)).text).toMatch(new RegExp(`${escape(aName)} keeps their history private\\.`, 'i'));
    note('10 green: five kinds listed; history refused → read → refused');
  }, 120_000);

  it('step 11 [instant · player] — A: competence to `list:friends` with B on it: B reads, C is refused, and C\'s card of A shows no bands', async () => {
    // Before: C's card shows A's bands (the check below can see them).
    expect((await say(c, `score ${aName}`)).text, 'the bands are on the card while public').toMatch(/skilled: horticulture \(\w+\)/);
    const filed = await say(a, `contacts add --char ${bName} friends`);
    expectOk(filed.r);
    const set = await say(a, 'privacy competence list:friends');
    expectOk(set.r);
    expect(set.text, set.text).toContain('Your competence can now be seen only by the people on your list "friends".');
    const friend = await say(b, `competence ${aName}`);
    expectOk(friend.r);
    expect(friend.text, friend.text).toMatch(/horticulture — \w+/);
    const stranger = await say(c, `competence ${aName}`);
    expect(stranger.text, stranger.text).toMatch(new RegExp(`${escape(aName)} keeps their competence private\\.`, 'i'));
    const card = await say(c, `score ${aName}`);
    expectOk(card.r);
    expect(card.text, card.text).toMatch(/renown: \w+/); // the card itself still reads
    expect(card.text, '⛔ no bands on a stranger\'s card').not.toMatch(/skilled:/);
    expect((await say(b, `score ${aName}`)).text, 'a friend\'s card keeps them').toMatch(/skilled: horticulture/);
    note('11 green: B on the list reads, C refused, C\'s card without bands, B\'s with');
  }, 120_000);

  it('step 12 [instant · player] — the executive cannot read A\'s papers; K inspects with cause and reads by two routes; A is told; the log names no one; B still refused; lifted, K is refused again', async () => {
    // ⭐ Before: the `/home` root's holder reads nothing inside a home, nor does a constable.
    expect((await say(founder, `cat ${aNote}`)).text, 'the executive').toContain(`You hold no title over ${aNote}, and it is not public.`);
    expect((await say(k, `cat ${aNote}`)).text, 'K before').toContain(`You hold no title over ${aNote}, and it is not public.`);

    const noCause = await say(k, `mod inspect ${aName}`);
    expectRefused(noCause.r);
    expect(noCause.text, noCause.text).toMatch(new RegExp(`Say why: mod inspect ${escape(aName)} "<cause>"\\.`, 'i'));

    a.clearCaptures();
    const act = await say(k, `mod inspect ${aName} "${CAUSE}"`, 1_000);
    expectOk(act.r);
    const opened = new RegExp(`Opened ${escape(aName)}'s home to the Constabulary for 1 day: "${escape(CAUSE)}"\\. Entry (\\d+)\\.`, 'i').exec(act.text);
    expect(opened, act.text).not.toBeNull();
    firstInspection = Number(opened![1]);
    liveInspections.push(firstInspection);
    expect(act.text, act.text).toMatch(new RegExp(`${escape(aName)} has been told\\.`, 'i'));

    // During: K reads by `cat` and by `ls`.
    const read = await say(k, `cat ${aNote}`);
    expectOk(read.r);
    expect(read.text, read.text).toMatch(/An Arrival Note/);
    const list = await say(k, `ls ${aHome}`);
    expectOk(list.r);
    expect(list.text, list.text).toMatch(/papers/);
    expect((await say(b, `cat ${aNote}`)).text, 'B is not the Constabulary').toContain(`You hold no title over ${aNote}, and it is not public.`);
    // ⚠ Not the founder here: the founder is ex officio High Constable, and
    // an inspection opens the home to the Constabulary — its constables and
    // its head (plan D12, D61). C holds no seat there.
    expect((await say(c, `cat ${aNote}`)).text, 'nor a member outside the Constabulary').toContain(`You hold no title over ${aNote}, and it is not public.`);

    // A is told: the entry and the contest line.
    await a.listen(1_000).catch(() => '');
    const told = heard(a);
    expect(told, told).toMatch(
      new RegExp(`The Constabulary has opened your home to inspect it, until [^,]+, because: "${escape(CAUSE)}"\\. Entry ${firstInspection}\\.`),
    );
    expect(told, told).toContain(`You may contest it: court contest --entry ${firstInspection} <your statement>.`);

    // The public log: by seat, "a home", never whose, never why.
    const log = await say(b, 'conduct log', 1_000);
    const line = new RegExp(`#${firstInspection} · \\d{1,2} [A-Z][a-z]{2} · the Constabulary opened a home to inspection, uncited for 1 day`).exec(log.text);
    expect(line, log.text).not.toBeNull();
    expect(log.text, '⛔ the log never names the member').not.toMatch(new RegExp(escape(aName), 'i'));
    expect(log.text, '⛔ nor carries the home\'s key').not.toContain(aKey);
    expect(log.text, '⛔ nor the cause').not.toContain(CAUSE);

    const lifted = await say(k, `mod inspect --entry ${firstInspection} --lift`);
    expectOk(lifted.r);
    expect(lifted.text, lifted.text).toMatch(new RegExp(`Entry ${firstInspection} is changed\\. Entry \\d+: `));
    liveInspections.splice(liveInspections.indexOf(firstInspection), 1);

    // After: refused again.
    expect((await say(k, `cat ${aNote}`)).text, 'K after the lift').toContain(`You hold no title over ${aNote}, and it is not public.`);
    // ⭐ And the `/home` root's holder is refused again with it: what admitted
    // the founder was the inspection, never the root's title.
    expect((await say(founder, `cat ${aNote}`)).text, 'the executive after the lift').toContain(`You hold no title over ${aNote}, and it is not public.`);
    note(`12 green: executive and K refused; entry ${firstInspection}: K read by cat and ls, A told, the log anonymous; lifted, K refused`);
  }, 180_000);

  it('step 13 [instant · staged] — A saves into A\'s home through the CMS: a clean save flags nothing; a filtered one saves alike and flags once; a second files no second flag', async () => {
    const start = await homeFlags();
    const clean = await cmsSave(a, `${aHome}/notes/clean-${run}`, 'a note about the weather');
    expect(clean.status, JSON.stringify(clean.json)).toBe(200);
    expect((await homeFlags()).count, '⭐ a clean save flags nothing — a flag on every write fails here').toBe(start.count);

    const dirty = await cmsSave(a, `${aHome}/notes/filtered-${run}`, `a note that says ${FILTERED}`);
    expect(dirty.status, JSON.stringify(dirty.json)).toBe(200);
    const shape = (j: Record<string, unknown>): Record<string, unknown> => ({ ...j, path: undefined });
    expect(shape(dirty.json), 'the filtered save answers as the clean one does').toEqual(shape(clean.json));
    const flagged = await homeFlags();
    expect(flagged.count, 'one flag about A\'s home').toBe(start.count + 1);
    homeFlag = flagged.entries.find((n) => !start.entries.includes(n)) ?? 0;
    expect(homeFlag).toBeGreaterThan(0);

    const twice = await cmsSave(a, `${aHome}/notes/filtered-again-${run}`, `${FILTERED} again`);
    expect(twice.status, JSON.stringify(twice.json)).toBe(200);
    expect((await homeFlags()).count, 'one open flag per home').toBe(start.count + 1);
    // The member's own read is untouched by the flag.
    expect((await say(a, `cat ${aHome}/notes/filtered-${run}`)).text).toContain(FILTERED);
    note(`13 green: clean +0, filtered +1 (flag ${homeFlag}), filtered again +0`);
  }, 180_000);

  it('step 14 [restart] — readers, privacy settings, ballots and the inspection record all survive: steps 2, 4, 7, 8, 9, 10, 11 and 12\'s reads answer the same', async () => {
    // Set up what must come back: a public folder in A's home, and a second
    // inspection (answering step 13's flag) open across the restart.
    expectOk((await say(a, `title readers ${JOURNAL()} public`)).r);
    const act = await say(k, `mod inspect ${aName} "${CAUSE_2}" --report ${homeFlag}`, 1_000);
    expectOk(act.r);
    const opened = /Entry (\d+)\./.exec(act.text);
    expect(opened, act.text).not.toBeNull();
    secondInspection = Number(opened![1]);
    liveInspections.push(secondInspection);

    for (const x of [founder, a, b, c, w, p, s, k]) x.close();
    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the shutdown save ran to the end').toBe(false);
    await openAll();

    // 2 — the folder listed, its inside refused.
    expect(homesIn((await say(b, 'ls /home')).text)).toContain(aHome);
    expect((await say(b, `ls ${aHome}`)).text).toContain(`You hold no title over ${aHome}, and it is not public.`);
    expect((await say(b, `cat ${aNote}`)).text).toContain(`You hold no title over ${aNote}, and it is not public.`);

    // 4 — refused for A's, answered for W's own.
    const acct = `(await BankingApi.accountIdsOf('${aId}'))[0]`;
    refusedWith(await evalRead(w, `(await BankingApi.entriesFor(${acct})).length`), 'You may read only your own accounts.', 'A\'s entries after the restart');
    refusedWith(await evalRead(w, `(await RenownApi.eventsFor('${aId}')).length`), 'You may read only your own standing.', 'A\'s renown events after the restart');
    refusedWith(await evalRead(w, `(await PersistApi.find('bank_ledger', {})).length`), /denied PersistApi\.find\(\)/, 'PersistApi after the restart');
    expect(
      answered(await evalRead(w, `(await BankingApi.entriesFor((await BankingApi.accountIdsOf(self.getIdentityPath()))[0])).length`), 'W\'s entries after the restart') as number,
    ).toBeGreaterThanOrEqual(1);

    // 7 — each vote in its own mode, and the closed totals.
    const ch = await storedBallots(changeable);
    expect(ch.length).toBe(3);
    for (const row of ch) expect(JSON.stringify(row)).not.toContain('account:');
    expect(ch.filter((r) => r.answer === 1).length).toBe(1);
    expect(ch.filter((r) => r.answer === 2).length).toBe(2);
    expect((await say(c, `poll ${changeable}`)).text).toContain(`closed ${changeableTotals}`);
    const fi = await storedBallots(final);
    expect(fi.filter((r) => typeof r.voter === 'string').length).toBe(0);
    expect(fi.filter((r) => Array.isArray(r.urn)).length).toBe(1);
    const pu = await storedBallots(publicVote);
    expect(pu.length).toBe(2);
    for (const row of pu) expect(String(row.voter)).toMatch(/^account:/);

    // 8 — the public folder still public, the rest of the home still private.
    expect((await say(b, `cat ${JOURNAL_DOC()}`)).text, 'the folder\'s setting persisted').toContain(JOURNAL_TEXT);
    expect((await say(a, `title readers ${aHome}`)).text).toContain(`Readers of ${aHome}: private — you (the default for a home).`);
    expectOk((await say(a, `title readers ${JOURNAL()} --inherit`)).r);
    expect((await say(b, `cat ${JOURNAL_DOC()}`)).text).toContain(`You hold no title over ${JOURNAL_DOC()}, and it is not public.`);

    // 9 — private plus B, as set.
    expect((await say(p, `title readers ${HALL_PAPERS}`)).text).toMatch(
      new RegExp(`Readers of ${escape(HALL_PAPERS)}: private — the testbed hall's proprietor and staff, and ${escape(bName)}\\.`, 'i'),
    );
    expect((await say(b, `cat ${RECEIPT}`)).text).toContain(RECEIPT_FACE);
    expect((await say(c, `cat ${RECEIPT}`)).text).toContain(`You hold no title over ${RECEIPT}, and it is not public.`);
    expect((await say(s, `cat ${RECEIPT}`)).text).toContain(RECEIPT_FACE);

    // 10 + 11 — the privacy settings as A left them.
    const list = await say(a, 'privacy');
    expect(list.text, list.text).toContain('history private your deeds (chronicle)');
    expect(list.text, list.text).toContain('competence list:friends');
    expect((await say(b, `chronicle ${aName}`)).text).toMatch(new RegExp(`${escape(aName)} keeps their history private\\.`, 'i'));
    expect((await say(b, `competence ${aName}`)).text).toMatch(/horticulture — \w+/);
    expect((await say(c, `competence ${aName}`)).text).toMatch(new RegExp(`${escape(aName)} keeps their competence private\\.`, 'i'));

    // 12 — the executive still refused; the open inspection still admits K;
    // both entries in the log, anonymous.
    // (The founder is ex officio High Constable, so while the second
    // inspection is open the founder reads as the Constabulary's head — plan
    // D12/D61; C holds no seat there and is refused.)
    expect((await say(c, `cat ${aNote}`)).text).toContain(`You hold no title over ${aNote}, and it is not public.`);
    expect((await say(k, `cat ${aNote}`)).text, 'the second inspection survived the restart').toMatch(/An Arrival Note/);
    const log = await say(b, 'conduct log', 1_000);
    expect(log.text, log.text).toMatch(new RegExp(`#${firstInspection} · \\d{1,2} [A-Z][a-z]{2} · the Constabulary opened a home to inspection`));
    expect(log.text, log.text).toMatch(new RegExp(`#${secondInspection} · \\d{1,2} [A-Z][a-z]{2} · the Constabulary opened a home to inspection`));
    expect(log.text).not.toMatch(new RegExp(escape(aName), 'i'));
    expect(log.text).not.toContain(aKey);
    const lifted = await say(k, `mod inspect --entry ${secondInspection} --lift`);
    expectOk(lifted.r);
    liveInspections.splice(liveInspections.indexOf(secondInspection), 1);
    expect((await say(k, `cat ${aNote}`)).text).toContain(`You hold no title over ${aNote}, and it is not public.`);
    expect((await say(founder, `cat ${aNote}`)).text, 'the executive, once no inspection is open').toContain(`You hold no title over ${aNote}, and it is not public.`);
    note(`14 green: after the restart — readers, privacy, ballots, inspections ${firstInspection} and ${secondInspection} read back`);
  }, 2_400_000); // a reboot of the whole world: ~20 min on this machine
});
