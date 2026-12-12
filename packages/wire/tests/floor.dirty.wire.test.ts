/**
 * The floor — the blocking drive (floor plan § Test & gate strategy),
 * driven over the real socket. Built wave by wave; W4 lands the bill:
 *
 * - **step 1 (the bill half)** — anyone's `bill` is empty;
 * - **step 2** — W drafts a bill, writes its text, files it; it is seeking a
 *   second; W cannot second it; B seconds it; it is on the floor;
 * - **step 3** — A, B, C support, W opposes; `bill <n>` shows the Capital
 *   House's live count (quorum in weight), the positions by name, and the
 *   other houses with no quorum;
 * - **step 11** — `bill amend`: a new version keeps the number, is filed
 *   beside the one on the floor, which leaves only when the new one is
 *   seconded; positions do not carry.
 *
 * W5 lands the houses, certification and the Prime Minister:
 *
 * - **step 1 (the chamber half)** — `chamber` shows three houses, no
 *   Speakers, quorums in weight; one house in full; no such house;
 * - **step 4** — conviction builds (the clock staged): the Capital House's
 *   count crosses; `chamber capital` shows it waiting certification;
 * - **step 5** — the window ends: it certifies itself, on the record, and
 *   its author is told; one house is not passage;
 * - **step 6** — the Consumer House reaches quorum, crosses, certifies; the
 *   bill is passed and goes to the Prime Minister with its window;
 * - **step 7** — P, who supported it, cannot veto it; P vetoes a bill they
 *   never touched, with a reason; it stays on the floor;
 * - **step 8** — silence enacts the first; the law is in force; the vetoed
 *   one is overridden when its third house certifies;
 * - **step 9** — the seated Speaker (the test seam until W6 elects one)
 *   certifies one count early, holds another with a reason (shown on
 *   `bill` and `chamber`), and releasing it lets it certify itself;
 * - **step 10** — an unseconded bill lapses; its author, away, is told at
 *   their next entry.
 *
 * ⚠ The crawl's lines are offered to hosts on air; this drive casts no
 * streamer, so it does not read them (W8's drive does).
 *
 * Cast: W, A, B, C — members with capital standing staged
 * (`stageStanding`, the faucet's staging tool) — and nine bystanders, every
 * account holding the consumer grant, so the Consumer House lacks a quorum.
 * The Labor House has no faucet: it has no weight and no quorum.
 *
 * ⚠ `.dirty.`: it files bills and opens their votes (kept until the
 * nightly reset), and writes drafts in the cast's homes. Reset the database
 * before each full run.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  stageStanding,
  advanceWorldClock,
  PLAZA,
  SERVER_URL,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'files bills and opens their votes (kept by no reset but the nightly one), and writes drafts in homes';

declareFile({
  file: 'floor.dirty.wire.test.ts',
  // `compact-law` ships the `law` kind a draft is, and the Acts a bill amends.
  packs: ['platform', 'test-fixtures', 'compact-law'],
  dirtyReason: DIRTY_REASON,
});

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (n.kind === 'refused' || n.kind === 'command-rejected' || n.kind === 'controller-rejected' || n.kind === 'validator-failed') {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

/** Write a document the way a person does (the CMS's document write): its JSON body. */
async function writeDocument(s: Session, path: string, data: Record<string, unknown>): Promise<void> {
  const base = SERVER_URL();
  const headers = { cookie: s.cookie };
  const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
  const res = await fetch(`${base}/api/cms/write`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend: 'document', path, body: JSON.stringify(data) }),
  });
  expect(res.status, `write ${path}: ${await res.clone().text()}`).toBe(200);
}

/** A new law's text, as its author writes it. */
function lawText(title: string, provision: string): Record<string, unknown> {
  return {
    title,
    instrument: 'directive',
    status: 'draft',
    version: 'v0',
    enactment: { process: 'enacted', body: 'the legislature', when: '' },
    articles: [{ id: '1', title: 'Shifts', provisions: [{ id: '1.1', text: provision }] }],
  };
}

let w: Session;
let a: Session;
let b: Session;
let c: Session;
/** The Prime Minister, and a Speaker of the Capital House seated by the test seam (W6 elects one). */
let p: Session;
let sp: Session;
const bystanders: Session[] = [];
const bystanderHandles: string[] = [];
const handles = { w: '', a: '', b: '', c: '', p: '', sp: '' };
const record: string[] = [];
/** The bill steps 2, 3 and 11 drive. */
let bill = '';
/** Steps 4–8: one bill P supports (it is enacted by silence), one P never touches (P vetoes it). */
let carried = '';
let vetoed = '';

/** The floor's windows, shortened by the Prime Minister for the drive (an hour stands for each). */
const SHORT: ReadonlyArray<[string, number]> = [
  ['conviction.buildPeriodSeconds', 3600],
  ['legislature.certifyWindowSeconds', 3600],
  ['legislature.vetoWindowSeconds', 7200],
  ['legislature.secondLapseSeconds', 7200],
];

/** The CMS's read of a document: its JSON body. */
async function readDocument(s: Session, path: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${SERVER_URL()}/api/cms/read?backend=document&path=${encodeURIComponent(path)}`, {
    headers: { cookie: s.cookie },
  });
  const read = (await res.json()) as { content?: string; body?: string };
  return JSON.parse(read.content ?? read.body ?? '{}') as Record<string, unknown>;
}

/** W drafts a new law, writes it, files it; B seconds it. Its number and its law's path. */
async function fileAndSecond(title: string, provision: string): Promise<{ n: string; law: string }> {
  const drafted = await say(w, `bill draft "${title}"`);
  const m = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./.exec(drafted.text);
  expect(m, drafted.text).not.toBeNull();
  await writeDocument(w, m![1]!, lawText(title, provision));
  const filed = await say(w, `bill file ${m![2]}`);
  const n = /Filed bill (\d+)/.exec(filed.text)?.[1];
  expect(n, filed.text).toBeTruthy();
  const seconded = await say(b, `bill second ${n}`);
  expect(seconded.text, seconded.text).toContain(`Seconded bill ${n}.`);
  return { n: n!, law: `/compact/law/${m![2]}` };
}

suite('the floor — the blocking drive', () => {
  beforeAll(async () => {
    handles.w = uniqueHandle('floor-w');
    handles.a = uniqueHandle('floor-a');
    handles.b = uniqueHandle('floor-b');
    handles.c = uniqueHandle('floor-c');
    w = await Session.open(handles.w, { startLocation: PLAZA });
    a = await Session.open(handles.a, { startLocation: PLAZA });
    b = await Session.open(handles.b, { startLocation: PLAZA });
    c = await Session.open(handles.c, { startLocation: PLAZA });
    handles.p = uniqueHandle('floor-p');
    handles.sp = uniqueHandle('floor-sp');
    p = await Session.open(handles.p, { startLocation: PLAZA, offices: ['prime-minister'] });
    sp = await Session.open(handles.sp, { startLocation: PLAZA, offices: ['speaker-capital-house'] });
    for (let i = 0; i < 9; i++) {
      bystanderHandles.push(uniqueHandle(`floor-by${i}`));
      bystanders.push(await Session.open(bystanderHandles[i]!, { startLocation: PLAZA }));
    }
    // Capital standing, staged (the faucet's tool): the transcript's weights.
    await stageStanding(handles.a, 'capital', 900);
    await stageStanding(handles.c, 'capital', 640);
    await stageStanding(handles.b, 'capital', 300);
    await stageStanding(handles.w, 'capital', 660);
  }, 600_000);

  afterAll(async () => {
    for (const h of Object.values(handles)) await stageStanding(h, 'capital', null).catch(() => undefined);
    for (const h of [handles.sp]) await stageStanding(h, 'producer', null).catch(() => undefined);
    for (const s of [w, a, b, c, p, sp, ...bystanders]) if (s?.isOpen()) s.close();
    console.log(`\n── floor drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('step 1 [instant · player] — anyone\'s `bill` is empty', async () => {
    const docket = await say(bystanders[0]!, 'bill');
    expectOk(docket.r);
    expect(docket.text, docket.text).toContain('Seeking a second: none.');
    expect(docket.text, docket.text).toContain('On the floor: none.');
    expect(docket.text, docket.text).toContain('Awaiting the Prime Minister: none.');
    // The chamber half (W5): three houses, no Speaker seated but the test
    // seam's Capital one — so the Labor and Consumer seats read vacant.
    const chambers = await say(bystanders[0]!, 'chamber');
    expectOk(chambers.r);
    expect(chambers.text, chambers.text).toMatch(/The Capital House — Speaker: \S+ · members \d+ · quorum [\d,]+ of [\d,]+/);
    expect(chambers.text, chambers.text).toMatch(/The Labor House — Speaker: vacant · members 0 · quorum 0 of 0/);
    expect(chambers.text, chambers.text).toMatch(/The Consumer House — Speaker: vacant · members \d+ · quorum [\d,]+ of [\d,]+/);
    const consumer = await say(bystanders[0]!, 'chamber consumer');
    expect(consumer.text, consumer.text).toContain('The Consumer House — Speaker: vacant (counts certify themselves)');
    expect(consumer.text, consumer.text).toMatch(/Members: \d+ · quorum [\d,]+ of [\d,]+/);
    expect(consumer.text, consumer.text).toContain('Waiting certification: none.');
    const none = await say(bystanders[0]!, 'chamber senate');
    expect(none.text, none.text).toContain('There is no senate house. The houses are capital, labor and consumer.');
    record.push('1 green: the docket is empty; three houses, quorums in weight; no such house');
  }, 60_000);

  it('step 2 [instant · player] — W drafts, writes, files; W cannot second it; B seconds it; it is on the floor', async () => {
    const title = 'Capture labor standing from shifts worked';
    const drafted = await say(w, `bill draft "${title}"`);
    expectOk(drafted.r);
    const m = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\. Write its text, then `?bill file ([a-z0-9-]+)/.exec(drafted.text);
    expect(m, drafted.text).not.toBeNull();
    const [, path, name] = m!;
    // The draft's name is taken now.
    const again = await say(w, `bill draft "${title}"`);
    expect(again.text, again.text).toContain(`You already have a draft called ${name}.`);
    // A law that is not there.
    const noLaw = await say(w, 'bill draft "Nothing" --amends no-such-law');
    expect(noLaw.text, noLaw.text).toContain('There is no law called no-such-law.');
    // W writes its text as any document.
    await writeDocument(w, path!, lawText(title, 'A shift worked is labor standing.'));
    // Somebody else may not file it.
    const notYours = await say(a, `bill file ${path}`);
    expect(notYours.text, notYours.text).toContain('That draft is not yours to file.');
    const filed = await say(w, `bill file ${name}`);
    const n = /Filed bill (\d+), "([^"]+)"\. Its text is frozen\. It needs a second\./.exec(filed.text);
    expect(n, filed.text).not.toBeNull();
    expect(n![2]).toBe(title);
    bill = n![1]!;
    const seeking = await say(bystanders[0]!, 'bill');
    expect(seeking.text, seeking.text).toMatch(new RegExp(`Seeking a second: ${bill} ${title} — \\S+, filed \\d+ [A-Z][a-z]+`));
    expect(seeking.text, seeking.text).toContain('On the floor: none.');
    const own = await say(w, `bill second ${bill}`);
    expect(own.text, own.text).toContain('A bill needs a second from another member.');
    expect(reasonOf(own.r)).toBe('floor-own-second');
    // Every account holds the consumer grant, so a member with no standing
    // at all is staged: this bystander's grant read as nothing.
    await stageStanding(bystanderHandles[1]!, 'consumer', 0);
    const nobody = await say(bystanders[1]!, `bill second ${bill}`);
    await stageStanding(bystanderHandles[1]!, 'consumer', null);
    expect(nobody.text, nobody.text).toContain('A second needs some standing, of any kind.');
    const seconded = await say(b, `bill second ${bill}`);
    expect(seconded.text, seconded.text).toContain(`Seconded bill ${bill}. It is on the floor. (A second is not support.)`);
    const twice = await say(c, `bill second ${bill}`);
    expect(twice.text, twice.text).toContain(`Bill ${bill} is already on the floor.`);
    const docket = await say(bystanders[0]!, 'bill');
    expect(docket.text, docket.text).toContain('Seeking a second: none.');
    expect(docket.text, docket.text).toMatch(new RegExp(`On the floor: ${bill} ${title} — \\S+ · seconded by \\S+`));
    const none = await say(bystanders[0]!, 'bill 999');
    expect(none.text, none.text).toContain('There is no bill 999.');
    record.push(`2 green: bill ${bill} drafted, written, filed; own second refused; no-standing second refused; B seconded`);
  }, 180_000);

  it('step 3 [instant · player] — positions; the live count by name, quorum in weight; the other houses no quorum', async () => {
    expect(bill, 'step 2 filed the bill').not.toBe('');
    for (const s of [a, b, c]) {
      const r = await say(s, `bill support ${bill}`);
      expect(r.text, r.text).toContain(`You support bill ${bill}. Your support grows the longer you hold it.`);
    }
    const already = await say(a, `bill support ${bill}`);
    expect(already.text, already.text).toContain(`You already support bill ${bill}.`);
    const opposed = await say(w, `bill oppose ${bill}`);
    expect(opposed.text, opposed.text).toContain(`You oppose bill ${bill}. Your opposition grows the longer you hold it.`);
    const one = await say(bystanders[2]!, `bill ${bill}`);
    expect(one.text, one.text).toMatch(new RegExp(`${bill} Capture labor standing from shifts worked — version 1, filed by \\S+, seconded by \\S+`));
    expect(one.text, one.text).toContain('A shift worked is labor standing.');
    // Capital: everyone of the cast has taken a position — 2,500 of 2,500, a third needed.
    expect(one.text, one.text).toMatch(/Capital House: support \d+% · oppose \d+% · quorum met \(2,500 of 2,500 has taken a position; 833 needed\)/);
    expect(one.text, one.text).toContain('Labor House: no quorum · Consumer House: no quorum');
    const supporting = /Supporting: ([^\n]*?) Opposing:/.exec(one.text)?.[1] ?? '';
    for (const h of [handles.a, handles.b, handles.c]) expect(supporting.toLowerCase(), one.text).toContain(h.toLowerCase());
    expect(supporting, one.text).toMatch(/\(Capital \d+( · Consumer \d+)?\)/);
    const opposing = /Opposing: (.*?) Discussion:/.exec(one.text)?.[1] ?? '';
    expect(opposing.toLowerCase(), one.text).toContain(handles.w.toLowerCase());
    expect(one.text, one.text).toContain(`Discussion: forum bill-${bill}`);
    const docket = await say(bystanders[2]!, 'bill');
    expect(docket.text, docket.text).toMatch(/Capital: support \d+% \(\d+\) · oppose \d+% \(\d+\) of 2,500 · quorum met/);
    expect(docket.text, docket.text).toMatch(/Labor: no quorum \(0 of 0\) · Consumer: no quorum \(\d+ of \d+\)/);
    record.push(`3 green: A, B, C support, W opposes; bill ${bill} shows Capital quorum met (2,500 of 2,500), Labor and Consumer no quorum, positions by name`);
  }, 180_000);

  it('step 4 [staged] — conviction builds: the Capital House\'s count crosses; `chamber capital` shows it waiting certification', async () => {
    // ⭐ A blocking drive's clock moves a game day at most (workflow.md § No
    // merge waits on the clock): the Prime Minister shortens the floor's
    // windows with `config` — they are settings, theirs until the Rules of
    // the Floor are law — so an hour of game time stands for each.
    for (const [key, value] of SHORT) expectOk(await p.cmd(`config ${key} ${value}`));
    const one = await fileAndSecond('Consumer standing from tips', 'A tip is consumer standing.');
    carried = one.n;
    const two = await fileAndSecond('Labor standing from shifts', 'A shift is labor standing.');
    vetoed = two.n;
    for (const n of [carried, vetoed]) {
      for (const s of [a, b, c]) expect((await say(s, `bill support ${n}`)).text).toContain(`You support bill ${n}.`);
      expect((await say(w, `bill oppose ${n}`)).text).toContain(`You oppose bill ${n}.`);
    }
    // P supports the first only (step 7 refuses P's veto of it).
    expect((await say(p, `bill support ${carried}`)).text).toContain(`You support bill ${carried}.`);
    // Support 1,840 against 660 of 2,500: it carries once its ramp reaches
    // a third of the house — about 27 minutes of the hour's build.
    await advanceWorldClock('40 minutes');
    const house = await say(bystanders[4]!, 'chamber capital');
    expect(house.text, house.text).toMatch(new RegExp(`Waiting certification: .*bill ${carried} \\(carried at \\d+ [A-Z][a-z]+ \\d\\d:\\d\\d, deadline \\d+ [A-Z][a-z]+ \\d\\d:\\d\\d\\)`));
    const one4 = await say(bystanders[4]!, `bill ${carried}`);
    expect(one4.text, one4.text).toMatch(/Capital House: carried — certifies itself \d+ [A-Z][a-z]+ \d\d:\d\d unless its Speaker acts/);
    record.push(`4 green: bills ${carried} and ${vetoed} crossed in the Capital House; waiting certification with a deadline`);
  }, 300_000);

  it('step 5 [staged] — the window ends: the count certifies itself; one house is not passage', async () => {
    await advanceWorldClock('1 hour');
    // The author reads it: the reconcile on their read tells them at once.
    const one = await say(w, `bill ${carried}`, 1500);
    expect(one.text, one.text).toMatch(/Capital House: carried — certified \d+ [A-Z][a-z]+ \d\d:\d\d/);
    expect(one.text, one.text).not.toContain('by its Speaker');
    expect(one.text, one.text).not.toContain('The Prime Minister: until');
    const docket = await say(bystanders[4]!, 'bill');
    expect(docket.text, docket.text).toContain('Awaiting the Prime Minister: none.');
    const house = await say(bystanders[4]!, 'chamber capital');
    expect(house.text, house.text).not.toMatch(new RegExp(`Waiting certification: .*bill ${carried} `));
    record.push(`5 green: the Capital House's count on bill ${carried} certified itself; not passed`);
  }, 300_000);

  it('step 6 [staged] — the Consumer House reaches quorum, crosses, certifies; the bill goes to the Prime Minister', async () => {
    for (const s of bystanders) {
      for (const n of [carried, vetoed]) expect((await say(s, `bill support ${n}`)).text).toContain(`You support bill ${n}.`);
    }
    await advanceWorldClock('2 hours');
    const docket = await say(bystanders[5]!, 'bill');
    expect(docket.text, docket.text).toMatch(
      new RegExp(`Awaiting the Prime Minister: ${carried} Consumer standing from tips — the Prime Minister has until \\d+ [A-Z][a-z]+ \\d\\d:\\d\\d`),
    );
    const one = await say(bystanders[5]!, `bill ${carried}`);
    expect(one.text, one.text).toMatch(/Consumer House: carried — certified \d+ [A-Z][a-z]+ \d\d:\d\d/);
    expect(one.text, one.text).toMatch(/The Prime Minister: until \d+ [A-Z][a-z]+ \d\d:\d\d; silence enacts\./);
    record.push(`6 green: the Consumer House certified bill ${carried}; passed, awaiting the Prime Minister`);
  }, 600_000);

  it('step 7 [instant · player] — P, who supported it, cannot veto; P vetoes a bill they never touched', async () => {
    const notPm = await say(a, `bill sign ${carried}`);
    expect(notPm.text, notPm.text).toContain('Only the Prime Minister signs a bill.');
    const notPmVeto = await say(a, `bill veto ${vetoed} "no"`);
    expect(notPmVeto.text, notPmVeto.text).toContain('Only the Prime Minister vetoes a bill.');
    const own = await say(p, `bill veto ${carried} "not yet"`);
    expect(own.text, own.text).toContain(`You took a position on bill ${carried}, so you cannot veto it.`);
    const noReason = await say(p, `bill veto ${vetoed}`);
    expect(noReason.text, noReason.text).toContain('A veto needs a reason.');
    const notAwaiting = await say(p, 'bill sign 1');
    expect(notAwaiting.text, notAwaiting.text).toContain('No bill awaits the Prime Minister.');
    const vetoes = await say(p, `bill veto ${vetoed} "not yet"`);
    expect(vetoes.text, vetoes.text).toContain(`You veto bill ${vetoed}. It stays on the floor; all three houses can override.`);
    const docket = await say(bystanders[6]!, 'bill');
    expect(docket.text, docket.text).toMatch(new RegExp(`On the floor: .*${vetoed} Labor standing from shifts`));
    expect(docket.text, docket.text).toContain(`${vetoed} vetoed: "not yet".`);
    const one = await say(bystanders[6]!, `bill ${vetoed}`);
    expect(one.text, one.text).toMatch(/Vetoed by the Prime Minister, \d+ [A-Z][a-z]+: "not yet"\./);
    record.push(`7 green: P's veto of bill ${carried} refused (a position); P vetoed bill ${vetoed}; it stays on the floor`);
  }, 300_000);

  it('step 8 [staged] — silence enacts; the law is in force; a third house overrides the veto', async () => {
    // The Labor House has no faucet: one member's labor standing is staged,
    // and they take a position now, so the third house crosses after the veto.
    await stageStanding(handles.sp, 'producer', 100);
    expect((await say(sp, `bill support ${vetoed}`)).text).toContain(`You support bill ${vetoed}.`);
    await advanceWorldClock('2 hours');
    const docket = await say(w, 'bill', 1500);
    expect(docket.text, docket.text).toContain(`${carried} enacted by silence.`);
    expect(docket.text, docket.text).toContain(`${vetoed} overridden — enacted.`);
    const one = await say(bystanders[7]!, `bill ${carried}`);
    expect(one.text, one.text).toMatch(/Enacted by silence, \d+ [A-Z][a-z]+\./);
    // The law document's new version is in force.
    const law = await readDocument(w, `/compact/law/consumer-standing-from-tips`);
    expect(law.status, JSON.stringify(law)).toBe('in-force');
    expect(law.version).toBe('v1');
    expect((law.enactment as { deliberation?: string[] }).deliberation).toEqual([`/compact/legislature/bills/${carried}`]);
    const late = await say(p, `bill sign ${carried}`);
    expect(late.text, late.text).toMatch(new RegExp(`The window to act on bill ${carried} closed \\d+ [A-Z][a-z]+ \\d\\d:\\d\\d\\.`));
    record.push(`8 green: bill ${carried} enacted by silence (the law in force, v1); bill ${vetoed} overridden by the third house`);
  }, 600_000);

  it('step 9 [instant · player] — the Speaker certifies early, holds another with a reason, and releasing it lets it certify', async () => {
    // A longer window here, so a hold can outlast it.
    expectOk(await p.cmd('config legislature.certifyWindowSeconds 7200'));
    const early = await fileAndSecond('Standing from attendance', 'Attendance is consumer standing.');
    const heldBill = await fileAndSecond('Standing from repairs', 'A repair is labor standing.');
    for (const n of [early.n, heldBill.n]) {
      for (const s of [a, b, c]) expect((await say(s, `bill support ${n}`)).text).toContain(`You support bill ${n}.`);
    }
    await advanceWorldClock('40 minutes');
    const notSpeaker = await say(a, `chamber certify ${early.n}`);
    expect(notSpeaker.text, notSpeaker.text).toContain("Only the house's Speaker certifies its count early.");
    const pm = await say(p, `chamber hold ${heldBill.n} "mine"`);
    expect(pm.text, pm.text).toContain("Only the house's Speaker holds its count.");
    const certified = await say(sp, `chamber certify ${early.n}`);
    expect(certified.text, certified.text).toContain(`You certify the Capital House's count on bill ${early.n}: carried.`);
    const again = await say(sp, `chamber certify ${early.n}`);
    expect(again.text, again.text).toContain('Already certified.');
    const one = await say(bystanders[8]!, `bill ${early.n}`);
    expect(one.text, one.text).toMatch(/Capital House: carried — certified by its Speaker, \d+ [A-Z][a-z]+ \d\d:\d\d/);
    const noReason = await say(sp, `chamber hold ${heldBill.n}`);
    expect(noReason.text, noReason.text).toContain('A hold needs a reason.');
    const held = await say(sp, `chamber hold ${heldBill.n} "a recusal is owed"`);
    expect(held.text, held.text).toContain(
      `You hold the Capital House's count on bill ${heldBill.n}: "a recusal is owed". It will not certify until you release it.`,
    );
    const docket = await say(bystanders[8]!, 'bill');
    expect(docket.text, docket.text).toContain('Capital: held by its Speaker — "a recusal is owed"');
    const house = await say(bystanders[8]!, 'chamber capital');
    expect(house.text, house.text).toMatch(new RegExp(`Held: bill ${heldBill.n} — "a recusal is owed" \\(since \\d+ [A-Z][a-z]+\\)`));
    // Held past its window, it does not certify itself.
    await advanceWorldClock('3 hours');
    expect((await say(bystanders[8]!, `bill ${heldBill.n}`)).text).toContain('Capital: held by its Speaker');
    const released = await say(sp, `chamber release ${heldBill.n}`);
    expect(released.text, released.text).toContain(`You release the Capital House's count on bill ${heldBill.n}.`);
    const notHeld = await say(sp, `chamber release ${heldBill.n}`);
    expect(notHeld.text, notHeld.text).toContain('Not held.');
    // Released past its window's end: decided at the release — it still carries.
    const after = await say(bystanders[8]!, `bill ${heldBill.n}`);
    expect(after.text, after.text).toMatch(/Capital House: carried — certified \d+ [A-Z][a-z]+ \d\d:\d\d/);
    record.push(`9 green: the Speaker certified bill ${early.n} early, held bill ${heldBill.n} with a reason, released it and it certified`);
  }, 600_000);

  it('step 10 [staged] — an unseconded bill lapses; its author, away, is told at their next entry', async () => {
    const drafted = await say(w, 'bill draft "Standing from nothing"');
    const m = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./.exec(drafted.text);
    expect(m, drafted.text).not.toBeNull();
    await writeDocument(w, m![1]!, lawText('Standing from nothing', 'Nothing is standing.'));
    const n = /Filed bill (\d+)/.exec((await say(w, `bill file ${m![2]}`)).text)?.[1];
    expect(n).toBeTruthy();
    w.close();
    // Let the socket's close land, so W's body is signed out when the lapse is read.
    await new Promise((r) => setTimeout(r, 3000));
    await advanceWorldClock('3 hours');
    const docket = await say(bystanders[8]!, 'bill');
    // The lapse shortened to two hours: the docket's days are whole, rounded.
    expect(docket.text, docket.text).toMatch(new RegExp(`${n} lapsed \\(no second in \\d+ days\\)\\.`));
    // W was away when it lapsed: told at their next entry, once.
    w = await Session.open(handles.w, { startLocation: PLAZA });
    await w.listen(3000).catch(() => '');
    const entry = squash(w.allFrames().map((f) => String(f.body ?? '')).join(' '));
    expect(entry, entry).toContain(`Your bill ${n} lapsed.`);
    expect(entry.split(`Your bill ${n} lapsed.`).length - 1, 'told once').toBe(1);
    record.push(`10 green: bill ${n} lapsed unseconded; its author was told at their next entry`);
  }, 600_000);

  it('step 11 [instant · player] — `bill amend`: the same number, version 2; the old leaves at the second; positions do not carry', async () => {
    expect(bill, 'step 2 filed the bill').not.toBe('');
    const amended = await say(a, `bill amend ${bill}`);
    const m = new RegExp(`Drafted (/home/\\S+/bills/([a-z0-9-]+)) from bill ${bill}\\. Write its changes, then \`?bill file ([a-z0-9-]+)`).exec(amended.text);
    expect(m, amended.text).not.toBeNull();
    const [, path, name] = m!;
    await writeDocument(a, path!, { ...lawText('Capture labor standing from shifts worked', 'A shift worked, and witnessed, is labor standing.'), bill: Number(bill) });
    const filed = await say(a, `bill file ${name}`);
    expect(filed.text, filed.text).toContain(
      `Filed version 2 of bill ${bill}. Its text is frozen. It needs a second; version 1 stays on the floor until then.`,
    );
    // Until the second, version 1 is on the floor and its positions stand.
    const before = await say(bystanders[3]!, `bill ${bill}`);
    expect(before.text, before.text).toContain('— version 1,');
    expect(before.text, before.text).toContain('Supporting:');
    const seconded = await say(c, `bill second ${bill}`);
    expect(seconded.text, seconded.text).toContain(`Seconded bill ${bill}. It is on the floor.`);
    const after = await say(bystanders[3]!, `bill ${bill}`);
    expect(after.text, after.text).toMatch(new RegExp(`${bill} Capture labor standing from shifts worked — version 2, filed by \\S+, seconded by \\S+`));
    expect(after.text, after.text).toMatch(/On the floor: version 2 \(filed \d+ [A-Z][a-z]+\)\. Earlier: version 1 \(filed \d+ [A-Z][a-z]+\)\./);
    expect(after.text, after.text).toContain('A shift worked, and witnessed, is labor standing.');
    expect(after.text, after.text).not.toContain('Supporting:');
    expect(after.text, after.text).not.toContain('Opposing:');
    const none = await say(a, `bill drop ${bill}`);
    expect(none.text, none.text).toContain(`You hold no position on bill ${bill}.`);
    record.push(`11 green: bill ${bill} version 2 filed beside version 1; seconded, version 1 left the floor; no position carried`);
  }, 180_000);
});
